'use client'

import { Ellipsis } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type StrokeStyleTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function StrokeStyleToken({ icon: Icon = Ellipsis, ...props }: StrokeStyleTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { StrokeStyleToken, type StrokeStyleTokenProps }
